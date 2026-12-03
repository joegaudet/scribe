# frozen_string_literal: true

require "rails"
require "active_record/railtie"
require "active_job/railtie"
require "action_controller/railtie"
require "scribe-rails"
require_relative "../lib/conformance"

module Dummy
  # The conformance app of docs/protocol.md. It exists only in the specs, never in the gem.
  class Application < Rails::Application
    config.load_defaults Rails::VERSION::STRING.to_f
    config.root = File.expand_path("..", __dir__)
    config.api_only = true
    config.eager_load = false
    config.hosts.clear
    config.secret_key_base = "scribe-conformance-app"
    config.logger = Logger.new($stdout)
    config.log_level = :warn
    config.active_job.queue_adapter = Conformance::HeldQueue.new
    config.middleware.use Conformance::PerformOnPoll
  end
end
