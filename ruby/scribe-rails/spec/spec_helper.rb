# frozen_string_literal: true

ENV["RAILS_ENV"] ||= "test"
ENV["SCRIBE_DUMMY_DATABASE"] ||= ":memory:"
require_relative "dummy/config/environment"

RSpec.configure do |config|
  config.disable_monkey_patching!
  config.expect_with(:rspec) { |c| c.syntax = :expect }
  config.before { Conformance.reset! }
  # The specs that need Postgres run only when SCRIBE_RAILS_PG_URL is set.
  config.filter_run_excluding postgres: true unless ENV["SCRIBE_RAILS_PG_URL"]
end

require_relative "support/api"
