# Estante do futuro (por criança) e Céu da família (da conta toda).
class FamiliaController < ApplicationController
  # GET /ceu
  def ceu = render(json: Ceu.new(current_account).to_h)

  # GET /profiles/:profile_id/estante
  def estante = render(json: Estante.new(profile, request.base_url).to_h)

  # PUT /profiles/:profile_id/estante/:slug { reencontrado: true|false }
  def reencontro
    title = Title.find_by!(slug: params[:slug])
    entry = profile.reading_entries.find_by!(title: title, status: "lido", liked: true)
    entry.update!(reencontrado_em: ActiveModel::Type::Boolean.new.cast(params[:reencontrado]) ? (entry.reencontrado_em || Time.current) : nil)
    render json: { slug: title.slug, reencontrado_em: entry.reencontrado_em }
  end

  private

  def profile = @profile ||= current_account.child_profiles.find(params[:profile_id])
end
