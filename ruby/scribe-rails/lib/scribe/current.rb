# frozen_string_literal: true

module Scribe
  # The open command of this request or job. Rails resets it after each request and job.
  class Current < ActiveSupport::CurrentAttributes
    attribute :command
  end
end
