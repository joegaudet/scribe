# frozen_string_literal: true

# The test parts of the conformance app: the start rows, the reset, and a job queue that the
# client steps with its polls.
module Conformance
  START = [
    { id: 1, title: "Alpha", body: "one", version: 1 },
    { id: 2, title: "Beta", body: "two", version: 1 },
    { id: 3, title: "Gamma", body: "three", version: 1 }
  ].freeze

  module_function

  # True for servers.d/rails-postgres.json.
  def postgres? = ENV["SCRIBE_DUMMY_PG"] == "1"

  def database
    path = ENV.fetch("SCRIBE_DUMMY_DATABASE", "tmp/conformance.sqlite3")
    path == ":memory:" ? nil : File.expand_path(path, File.expand_path("..", __dir__))
  end

  # Each boot starts from an empty database: a new file, or empty Postgres tables.
  def remove_database!
    return if postgres?
    return unless database

    FileUtils.mkdir_p(File.dirname(database))
    Dir.glob("#{database}*").each { |file| File.delete(file) }
  end

  def migrate!
    ActiveRecord::Migration.verbose = false
    if postgres?
      connection = ActiveRecord::Base.connection
      connection.tables.each { |table| connection.drop_table(table, force: :cascade) }
    end
    paths = [Scribe::Rails::Engine.root.join("db/migrate").to_s, Rails.root.join("db/migrate").to_s]
    ActiveRecord::MigrationContext.new(paths).migrate
  end

  def reset!
    HeldQueue.clear
    [Scribe::Change, Scribe::LogEntry, Scribe::Run, Scribe::Reply, Note].each(&:delete_all)
    Note.insert_all(START)
  end

  # Holds the jobs. `PerformOnPoll` performs one job before each poll of a run, so the steps of
  # a job are the same on each run of the suite.
  class HeldQueue < ActiveJob::QueueAdapters::AbstractAdapter
    @jobs = []
    @lock = Mutex.new

    class << self
      def push(data) = @lock.synchronize { @jobs << data }
      def shift = @lock.synchronize { @jobs.shift }
      def clear = @lock.synchronize { @jobs.clear }
    end

    def enqueue(job) = self.class.push(job.serialize)
    def enqueue_at(job, _timestamp) = enqueue(job)
  end

  # Performs the next held job before `GET /scribe/command-runs/:id`.
  class PerformOnPoll
    def initialize(app)
      @app = app
    end

    def call(env)
      if env["REQUEST_METHOD"] == "GET" && env["PATH_INFO"].start_with?("/scribe/command-runs/")
        data = HeldQueue.shift
        ActiveJob::Base.execute(data) if data
      end
      @app.call(env)
    end
  end
end
