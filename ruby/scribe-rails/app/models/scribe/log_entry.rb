# frozen_string_literal: true

module Scribe
  # One logged command: a sequence number in its scope, and its change rows.
  class LogEntry < ActiveRecord::Base
    has_many :change_rows, -> { order(:position) }, class_name: "Scribe::Change", dependent: :delete_all
  end
end
