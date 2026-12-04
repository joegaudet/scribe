# frozen_string_literal: true

module Scribe
  # Reindexes one indexer of `Scribe.config.indexers` from its `source`. It gives the number of
  # records. `bin/rails scribe:reindex[books]` runs it at once.
  class ReindexJob < ActiveJob::Base
    def perform(name) = Scribe.config.indexers.fetch(name).reindex
  end
end
