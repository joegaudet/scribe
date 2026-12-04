# frozen_string_literal: true

# The routes of docs/protocol.md. A command id has dots, so an id is not a format.
Scribe::Rails::Engine.routes.draw do
  scope format: false, constraints: { id: %r{[^/]+} } do
    get "commands", to: "commands#index"
    get "commands/:id/options", to: "commands#options"
    post "command-runs", to: "runs#create"
    get "command-runs/:id", to: "runs#show"
    get "history-entries", to: "history#index"
    post "undos", to: "history#undo"
    post "redos", to: "history#redo"
    post "search-results", to: "search_results#create"
    post "search-tokens", to: "search_tokens#create"
  end
end
