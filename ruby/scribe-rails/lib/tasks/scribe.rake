# frozen_string_literal: true

namespace :scribe do
  desc "Send all the records of an indexer of Scribe.config.indexers again: scribe:reindex[books]"
  task :reindex, [:name] => :environment do |_task, args|
    count = Scribe::ReindexJob.perform_now(args.fetch(:name))
    puts "scribe: #{count} records sent to #{args[:name]}"
  end
end
