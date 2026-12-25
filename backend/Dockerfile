# Imagem da API do GBM para o App Platform da DigitalOcean.
# O build roda a partir da raiz do repositório: a API também lê data/catalogo.json.
FROM ruby:3.3.6-slim

ENV RAILS_ENV=production \
    BUNDLE_WITHOUT="development:test" \
    BUNDLE_DEPLOYMENT=1 \
    BUNDLE_PATH=/usr/local/bundle

RUN apt-get update -qq && \
    apt-get install -y --no-install-recommends build-essential libpq-dev libyaml-dev curl ffmpeg && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /gbm/backend
COPY backend/Gemfile backend/Gemfile.lock ./
RUN bundle install && rm -rf ~/.bundle "${BUNDLE_PATH}"/ruby/*/cache

COPY backend/ ./
COPY data/ /gbm/data/
RUN bundle exec bootsnap precompile app/ lib/ || true

ENV PORT=8080
EXPOSE 8080
CMD ["bin/iniciar"]
