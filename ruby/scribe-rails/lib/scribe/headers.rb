# frozen_string_literal: true

module Scribe
  # The request headers of the command log (ADR 0009, ADR 0010). The rules are the same as in
  # packages/protocol/src/headers.ts.
  module Headers
    COMMAND = "X-Command"
    GROUP = "X-Command-Group"
    CLIENT_ID = "X-Command-Client-Id"
    IF_MATCH = "If-Match"
    SEQ = "X-Command-Seq"

    ID = /\A[a-z][A-Za-z0-9_.]{0,199}\z/
    SCOPE = /\A[a-z][a-z_-]{0,49}:\d{1,20}\z/
    UUID = /\A\h{8}-\h{4}-\h{4}-\h{4}-\h{12}\z/
    VERSION = %r{\A(?:W/)?"?(\d{1,15})"?\z}

    module_function

    # `<id>` or `<id>; scope=<kind>:<number>`. A blank value gives nil.
    def parse_command(value)
      return nil if value.to_s.strip.empty?

      id, *params = value.split(";").map(&:strip)
      fail_command unless ID.match?(id) && params.size <= 1
      scope = nil
      if params.size == 1
        match = /\Ascope=(.*)\z/.match(params.first)
        fail_command unless match && SCOPE.match?(match[1])
        scope = match[1]
      end
      { id: id, scope: scope }
    end

    def fail_command
      raise BadHeader.new(COMMAND, "Expected <command.id> or <command.id>; scope=<kind>:<id>.")
    end

    # `2`, `"2"` or `W/"2"`. A blank value and `*` give nil: no version check.
    def parse_if_match(value)
      text = value.to_s.strip
      return nil if text.empty? || text == "*"

      weak = text.start_with?("W/")
      bare = text.delete_prefix("W/")
      quoted = bare.length > 1 && bare.start_with?('"') && bare.end_with?('"')
      match = VERSION.match(text)
      # A quote on one side only is malformed. A weak tag must have quotes.
      if !match || bare.start_with?('"') != bare.end_with?('"') || (weak && !quoted)
        raise BadHeader.new(IF_MATCH, 'Expected a version: 2, "2" or W/"2".')
      end

      match[1].to_i
    end

    def parse_uuid(header, value)
      text = value.to_s.strip
      return nil if text.empty?
      raise BadHeader.new(header, "Expected a UUID.") unless UUID.match?(text)

      text.downcase
    end

    # Reads the four request headers. `get` takes a lower-case header name. Each bad header gives
    # one error of the 400 answer.
    def read(get)
      errors = []
      attempt = lambda do |parse|
        parse.call
      rescue BadHeader => e
        errors << e.to_error
        nil
      end
      value = {
        command: attempt.call(-> { parse_command(get.call(COMMAND.downcase)) }),
        group: attempt.call(-> { parse_uuid(GROUP, get.call(GROUP.downcase)) }),
        client_id: attempt.call(-> { parse_uuid(CLIENT_ID, get.call(CLIENT_ID.downcase)) }),
        if_match: attempt.call(-> { parse_if_match(get.call(IF_MATCH.downcase)) })
      }
      raise HttpError.new(400, errors) if errors.any?

      value
    end

    # The headers of a Rails request.
    def from_request(request)
      read(->(name) { request.headers[name] })
    end
  end
end
