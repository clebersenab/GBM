# Páginas públicas dos títulos (SEO e compartilhamento). Abertas, sem login.
class PublicTitlesController < ApplicationController
  allow_anonymous

  # GET /titles/public -> lista para o mapa do site
  def index
    expires_in 10.minutes, public: true
    render json: Title.published.order(:position, :id).map { |t| { id: t.slug, titulo: t.title, atualizado_em: t.updated_at } }
  end

  # GET /titles/:slug/public
  def show
    t = Title.published.includes(:cover_image).find_by!(slug: params[:slug])
    expires_in 10.minutes, public: true
    render json: t.public_view(request.base_url)
  end
end
