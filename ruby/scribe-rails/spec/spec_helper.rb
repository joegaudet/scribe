# frozen_string_literal: true

ENV["RAILS_ENV"] ||= "test"
ENV["SCRIBE_DUMMY_DATABASE"] ||= ":memory:"
require_relative "dummy/config/environment"

RSpec.configure do |config|
  config.disable_monkey_patching!
  config.expect_with(:rspec) { |c| c.syntax = :expect }
  config.before { Conformance.reset! }
end

require_relative "support/api"
