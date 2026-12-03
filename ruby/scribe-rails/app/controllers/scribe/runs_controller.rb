# frozen_string_literal: true

module Scribe
  # Runs a command, and gives the state of a run.
  class RunsController < ApplicationController
    def create
      command = Scribe.config.find_command(attributes["command"].to_s)
      raise HttpError.one(404, "not-found", "Command #{attributes['command']} does not exist") unless command

      context = attributes["context"].is_a?(Hash) ? attributes["context"] : {}
      args = attributes["arguments"] || {}
      forbidden! unless command.allowed?(scribe_user, context)
      check_needs(command, context)
      check_arguments(command, args)
      headers = Headers.from_request(request)

      reply = Reply.for(scribe_user_id, headers[:client_id])
      return render_document(200, reply.body, seq: reply.seq) if reply

      status, run = command.job? ? start_job(command, args, context) : run_now(command, args, context, headers)
      body = JSON.generate({ data: run.resource })
      if headers[:client_id]
        Reply.create!(actor_id: scribe_user_id, client_id: headers[:client_id], status: status,
                      content_type: MEDIA_TYPE, body: body, seq: run.seq)
      end
      render_document(status, body, seq: run.seq)
    end

    def show
      run = Run.find_by(id: params[:id])
      raise HttpError.one(404, "not-found", "Run #{params[:id]} does not exist") unless run

      render_document(200, { data: run.resource })
    end

    private

    def check_needs(command, context)
      missing = command.command_needs.reject { |key| context[key].present? }
      return if missing.empty?

      raise HttpError.one(422, "invalid-arguments", "Missing context",
                          detail: "The command needs #{missing.join(', ')}.",
                          source: { pointer: "/data/attributes/context" })
    end

    def check_arguments(command, args)
      problems = Schema.problems(command.command_arguments, args)
      return if problems.empty?

      raise HttpError.new(422, problems.map do |problem|
        Scribe.error_object(422, "invalid-arguments", "Invalid argument", detail: problem[:detail],
                                                                          source: { pointer: "/data/attributes/arguments#{problem[:pointer]}" })
      end)
    end

    def run_now(command, args, context, headers)
      scope = headers.dig(:command, :scope) || command.scope_for(context)
      instance = command.new(arguments: args, context: context, user: scribe_user, if_match: headers[:if_match])
      result, seq = Log.open(command_id: command.command_id, scope: scope, actor: scribe_user_id,
                             group: headers[:group], client_id: headers[:client_id]) { instance.call }
      run = Run.create!(command_id: command.command_id, arguments: args, context: context, status: "done",
                        result: result, seq: seq, actor_id: scribe_user_id)
      [201, run]
    end

    def start_job(command, args, context)
      run = Run.create!(command_id: command.command_id, arguments: args, context: context, status: "queued",
                        actor_id: scribe_user_id)
      CommandJob.perform_later(run.id, scribe_user)
      [202, run]
    end
  end
end
