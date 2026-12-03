# frozen_string_literal: true

module Scribe
  # An indexer (ADR 0020, 0062): a document mapper, upsert and delete in batches, and a reindex
  # of a relation. The engine is one of `Scribe::Indexers`.
  class Indexer
    attr_reader :engine, :batch_size

    # `map`: a proc that gives the document of a record, with an `id`. Leave out each field
    # that a user may not find. `source`: a proc that gives the relation of a full reindex.
    def initialize(engine:, map:, batch_size: 100, source: nil)
      @engine = engine
      @map = map
      @batch_size = batch_size
      @source = source
    end

    def upsert(records)
      records.each_slice(batch_size) { |batch| engine.upsert(batch.map { |record| document(record) }) }
    end

    def delete(ids)
      ids.map(&:to_s).each_slice(batch_size) { |batch| engine.delete(batch) }
    end

    # Sends all the records of the relation again, in batches. It gives the progress, from 0
    # to 1, to the block after each batch, so a job command can call `progress` with it. It
    # gives the number of records.
    def reindex(relation = @source&.call)
      total = relation.count
      count = 0
      relation.find_in_batches(batch_size: batch_size) do |batch|
        engine.upsert(batch.map { |record| document(record) })
        count += batch.size
        yield [count.fdiv(total), 1.0].min if block_given?
      end
      yield 1.0 if block_given? && total.zero?
      count
    end

    private

    def document(record)
      doc = @map.call(record).to_h.deep_stringify_keys
      doc.merge("id" => doc.fetch("id").to_s)
    end
  end

  # Keeps an index up to date with Active Record callbacks: an upsert after the commit of a
  # create or an update, and a delete after the commit of a destroy. A bulk update
  # (`update_all`) skips the callbacks: use a reindex after it.
  #
  #   class Book < ApplicationRecord
  #     include Scribe::Indexed
  #     scribe_index "books"
  #   end
  module Indexed
    extend ActiveSupport::Concern

    class_methods do
      # `name` is a key of `Scribe.config.indexers`.
      def scribe_index(name)
        after_commit(on: %i[create update]) { Scribe.config.indexers.fetch(name).upsert([self]) }
        after_commit(on: :destroy) { Scribe.config.indexers.fetch(name).delete([id]) }
      end
    end
  end
end
