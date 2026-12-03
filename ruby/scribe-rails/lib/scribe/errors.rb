# frozen_string_literal: true

module Scribe
  # An error with a status and a list of JSON:API error objects. The controllers answer with it.
  class HttpError < StandardError
    attr_reader :status, :errors

    def initialize(status, errors)
      @status = status
      @errors = errors
      super(errors.first&.dig(:title) || "error")
    end

    def self.one(status, code, title, **extra)
      new(status, [Scribe.error_object(status, code, title, **extra)])
    end
  end

  # One malformed header. `Headers.read` joins them into one 400 answer.
  class BadHeader < StandardError
    attr_reader :header

    def initialize(header, detail)
      @header = header
      super(detail)
    end

    def to_error
      Scribe.error_object(400, "bad-header", "Bad header", detail: message, source: { header: header })
    end
  end

  # A write at an old version (If-Match), or an undo of a record that changed. The answer is 409.
  class Stale < StandardError
    attr_reader :meta

    def initialize(meta, title = "The record changed")
      @meta = meta
      super(title)
    end

    def to_http
      HttpError.one(409, "stale", message, meta: meta)
    end
  end

  def self.error_object(status, code, title, **extra)
    { status: status.to_s, code: code, title: title, **extra }
  end
end
