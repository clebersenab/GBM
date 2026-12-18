# A landing e a plataforma ficam na Cloudflare Pages; a API, no App Platform da DigitalOcean.
# CORS_ORIGINS: lista separada por vírgula. As prévias da Vercel (gbm-*.vercel.app) também são aceitas.
Rails.application.config.middleware.insert_before 0, Rack::Cors do
  allow do
    listed = ENV.fetch("CORS_ORIGINS", "http://localhost:5173,http://localhost:8765").split(",").map(&:strip)
    # Apps (Capacitor): o iOS carrega a plataforma de capacitor://localhost e o Android de https://localhost.
    apps = %w[capacitor://localhost https://localhost]
    # Prévias da Cloudflare Pages: <hash>.gbm-historias.pages.dev
    origins(*listed, *apps, %r{\Ahttps://([a-z0-9-]+\.)?gbm-historias\.pages\.dev\z}, %r{\Ahttps://gbm-[a-z0-9-]+\.vercel\.app\z})
    resource "*", headers: :any, methods: %i[get post put patch delete options head]
  end
end
