# frozen_string_literal: true

module Scribe
  # The first answer to a write with `X-Command-Client-Id`. A retry with the same id and user
  # gets it again, and applies nothing.
  class Reply < ActiveRecord::Base
    def self.for(actor, client_id) = client_id && find_by(actor_id: actor, client_id: client_id)
  end
end
