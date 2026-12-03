# frozen_string_literal: true

class Note < ActiveRecord::Base
  include Scribe::Versioned

  validates :title, presence: true, length: { maximum: 80 }
end
