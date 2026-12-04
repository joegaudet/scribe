# frozen_string_literal: true

require_relative "application"

Conformance.remove_database!
Rails.application.initialize!
Conformance.migrate!
Conformance.reset!
