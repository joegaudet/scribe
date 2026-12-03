# frozen_string_literal: true

Scribe.configure do |config|
  # The test user header of docs/protocol.md. A request without it is Ada.
  config.current_user = ->(controller) { controller.request.headers["X-Test-User"].presence || "ada" }
  config.commands = %w[
    NoteCommands::NavHome NoteCommands::CreateNote NoteCommands::RenameNote NoteCommands::DeleteNote
    NoteCommands::OpenNote NoteCommands::ExportNotes NoteCommands::PurgeNotes
  ]
  config.tokens = {
    keys: {
      typesense: "conformance-typesense-key",
      meilisearch: { key: "conformance-meili-key", uid: "00000000-0000-4000-8000-000000000001" },
      algolia: "conformance-algolia-key"
    },
    indexes: ["books"],
    filter: ->(user) { { field: "owner", op: "eq", value: user } },
    allowed: ->(user, provider, _index) { !(user == "bob" && provider == "algolia") }
  }
end
