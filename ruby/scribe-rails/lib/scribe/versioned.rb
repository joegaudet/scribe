# frozen_string_literal: true

module Scribe
  # Each save moves `version` up by one (ADR 0010). The model needs an integer column `version`,
  # not null, default 0. A row that an undo puts back gets the logged version plus one.
  module Versioned
    extend ActiveSupport::Concern

    included do
      before_create { self.version = version.to_i + 1 }
      before_update { self.version = version_in_database.to_i + 1 }
    end
  end
end
