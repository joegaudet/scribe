# frozen_string_literal: true

Rails.application.routes.draw do
  # The test route of the conformance app. It comes before the mount, so the engine never sees it.
  post "/scribe/test/reset", to: "test#reset"
  mount Scribe::Rails::Engine => "/scribe"
  resources :notes, only: :update
end
