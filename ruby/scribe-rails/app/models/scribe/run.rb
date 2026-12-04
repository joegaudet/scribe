# frozen_string_literal: true

module Scribe
  # One run of a command. A job updates its status, progress and result.
  class Run < ActiveRecord::Base
    before_create { self.id ||= SecureRandom.uuid }

    def resource
      {
        type: "command-runs",
        id: id,
        attributes: { command: command_id, arguments: arguments, context: context, status: status,
                      progress: progress, result: result, seq: seq, error: error }
      }
    end
  end
end
