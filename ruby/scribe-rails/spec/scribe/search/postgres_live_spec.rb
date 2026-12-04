# frozen_string_literal: true

# The Postgres search on a real database. It runs only when SCRIBE_RAILS_PG_URL is set
# (spec_helper excludes the `postgres` tag otherwise). The table has its own name, so the
# conformance app can use the same database at the same time.
class PostgresSpecRecord < ActiveRecord::Base
  self.abstract_class = true
end

RSpec.describe Scribe::Search::PostgresIndex, :postgres do

  before(:all) do
    PostgresSpecRecord.establish_connection(ENV.fetch("SCRIBE_RAILS_PG_URL"))
    connection = PostgresSpecRecord.connection
    connection.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    connection.execute("DROP TABLE IF EXISTS scribe_spec_books")
    connection.execute("CREATE TABLE scribe_spec_books (id text PRIMARY KEY, title text, author text, genre text, year integer)")
    connection.execute(<<~SQL)
      INSERT INTO scribe_spec_books VALUES
        ('1', 'Dune', 'Frank Herbert', 'sf', 1965), ('2', 'Foundation', 'Isaac Asimov', 'sf', 1951),
        ('3', 'Emma', 'Jane Austen', 'classic', 1815), ('4', 'Frankenstein', 'Mary Shelley', 'classic', 1818)
    SQL
    connection.execute(described_class.tsvector_column_sql(table: "scribe_spec_books", fields: %w[title author]))
  end

  after(:all) do
    PostgresSpecRecord.connection.execute("DROP TABLE IF EXISTS scribe_spec_books")
    PostgresSpecRecord.remove_connection
  end

  def index(**options)
    described_class.new(table: "scribe_spec_books", strategy: "fts", connection: -> { PostgresSpecRecord.connection },
                        schema: { searchable: %w[title author], facets: %w[genre], sortable: %w[year] }, **options)
  end

  it "finds a prefix and a typo, with highlights" do
    result = index.search({ "q" => "Frankenstain", "highlight" => ["title"] })
    expect(result[:hits].map { |h| h[:id] }).to eq(["4"])
    expect(index.search({ "q" => "Founda" })[:hits].first[:document]["title"]).to eq("Foundation")
    hit = index.search({ "q" => "dune", "highlight" => ["title"] })[:hits].first
    expect(hit[:highlights]["title"]).to eq([{ text: "Dune", match: true }])
  end

  it "filters, sorts, pages and counts facets" do
    result = index.search({ "q" => "", "filter" => { "field" => "genre", "op" => "in", "value" => %w[classic] },
                            "sort" => [{ "field" => "year", "direction" => "desc" }], "perPage" => 1, "page" => 2,
                            "facets" => ["genre"] })
    expect(result[:hits].map { |h| h[:id] }).to eq(["3"])
    expect(result.values_at(:total, :page, :perPage)).to eq([2, 2, 1])
    expect(result[:facets]).to eq({ "genre" => [{ value: "classic", count: 2 }] })
  end

  it "uses the stored tsvector column and leaves it out of the document" do
    result = index(tsvector: "search").search({ "q" => "austen" })
    expect(result[:hits].map { |h| h[:id] }).to eq(["3"])
    expect(result[:hits].first[:document]).not_to have_key("search")
  end
end
