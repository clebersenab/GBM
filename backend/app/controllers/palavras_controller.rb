# Minhas palavras de cada criança, por idioma: as palavras tocadas no balão de tradução do leitor.
class PalavrasController < ApplicationController
  before_action :load_profile

  # GET /profiles/:profile_id/palavras?idioma=en
  def index
    idioma = Idiomas::TRADUZIDOS.include?(params[:idioma]) ? params[:idioma] : @profile.idioma_efetivo
    lista = @profile.palavras.where(idioma: idioma).includes(:title).order(updated_at: :desc)
    render json: { idioma: idioma, palavras: lista.map(&:view) }
  end

  # POST /profiles/:profile_id/palavras { idioma, termo, traducao, slug? }
  def create
    return render(json: { error: "Outros idiomas fazem parte do plano E-books em todos os idiomas.", code: "plano_idiomas" }, status: :forbidden) unless current_account.idiomas?
    idioma = params.require(:idioma).to_s
    return render(json: { error: "idioma inválido" }, status: :unprocessable_entity) unless Idiomas::TRADUZIDOS.include?(idioma)
    # Só existe quando a leitura não está na língua nativa da criança.
    return render(json: { ignorada: true }) if idioma == @profile.lingua_nativa
    title = params[:slug].present? ? Title.find_by(slug: params[:slug]) : nil
    p = Palavra.registrar!(@profile, idioma: idioma, termo: params.require(:termo), traducao: params.require(:traducao), title: title)
    render json: p.view, status: :created
  end

  # DELETE /profiles/:profile_id/palavras/:id -> tira da lista (um toque por engano, por exemplo)
  def destroy
    @profile.palavras.find(params[:id]).destroy!
    head :no_content
  end

  private

  def load_profile = @profile = current_account.child_profiles.find(params[:profile_id])
end
