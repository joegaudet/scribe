# frozen_string_literal: true

module Scribe
  # One write of a logged command. An update keeps only the changed fields.
  class Change < ActiveRecord::Base
    belongs_to :log_entry

    def to_protocol
      { model: model, objectId: record_id, op: op, before: before, after: after,
        versionBefore: version_before, versionAfter: version_after }
    end
  end
end
