# frozen_string_literal: true

class CreateNotes < ActiveRecord::Migration[7.1]
  def change
    create_table :notes do |t|
      t.string :title, null: false
      t.string :body, null: false, default: ""
      t.integer :version, null: false, default: 0
    end
  end
end
