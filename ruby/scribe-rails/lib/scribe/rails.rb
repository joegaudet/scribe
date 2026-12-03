# frozen_string_literal: true

require "rails"
require "scribe/rails/version"

module Scribe
  # Scribe for Rails. Milestone M9 adds the engine, the command classes, the command log, the
  # search endpoint, key minting and the indexers.
  module Rails
    # Loads Scribe into a Rails app.
    class Railtie < ::Rails::Railtie
    end
  end
end
