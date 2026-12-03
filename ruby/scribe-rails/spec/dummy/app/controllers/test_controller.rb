# frozen_string_literal: true

# `POST /scribe/test/reset`: the store and the log go back to the start rows.
class TestController < ActionController::API
  def reset
    Conformance.reset!
    head :no_content
  end
end
