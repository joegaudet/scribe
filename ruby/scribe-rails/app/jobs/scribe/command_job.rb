# frozen_string_literal: true

module Scribe
  # Runs a job command (ADR 0013) and keeps its state in the run row.
  class CommandJob < ActiveJob::Base
    def perform(run_id, user = nil)
      run = Run.find(run_id)
      command = Scribe.config.find_command(run.command_id)
      run.update!(status: "running") if run.status == "queued"
      instance = command.new(arguments: run.arguments || {}, context: run.context || {}, user: user, run: run)
      result = instance.call
      return self.class.perform_later(run_id, user) if instance.requeued?

      run.update!(status: "done", progress: 1.0, result: result)
    rescue StandardError => e
      run&.update!(status: "failed",
                   error: Scribe.error_object(500, "command-failed", "The command failed", detail: e.message))
    end
  end
end
