# frozen_string_literal: true

module Scribe
  # Writes the changes of an undo and a redo through the model (ADR 0010). The host can register
  # its own reverter for a model with `Scribe.config.register_reverter`. A reverter has the same
  # five methods.
  class Reverter
    attr_reader :model_class

    def initialize(model_class)
      @model_class = model_class
    end

    def find(id) = model_class.find_by(model_class.primary_key => id)

    def create(attributes) = model_class.create!(attributes)

    def update(id, attributes) = find(id).tap { |row| row.update!(attributes) }

    def destroy(id) = find(id)&.destroy!

    # The version of the row, or nil when the row does not exist.
    def version(id) = find(id)&.version
  end
end
