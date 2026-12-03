# frozen_string_literal: true

require "json_schemer"

module Scribe
  # Checks the arguments of a run against the JSON Schema of the command (ADR 0011).
  module Schema
    module_function

    # Each problem: `pointer` (a JSON pointer below the arguments) and `detail`.
    def problems(schema, value)
      JSONSchemer.schema(schema.deep_stringify_keys).validate(value).flat_map do |error|
        if error["type"] == "required"
          error.dig("details", "missing_keys").map do |key|
            { pointer: "#{error['data_pointer']}/#{key}", detail: "#{key} is required" }
          end
        else
          [{ pointer: error["data_pointer"], detail: error["error"] }]
        end
      end
    end
  end
end
