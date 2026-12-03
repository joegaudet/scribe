# frozen_string_literal: true

module Scribe
  module Rails
    # The Scribe engine. Mount it in the host routes: `mount Scribe::Rails::Engine => "/scribe"`.
    # Copy the log tables with `bin/rails scribe:install:migrations`.
    class Engine < ::Rails::Engine
      isolate_namespace Scribe
    end
  end
end
