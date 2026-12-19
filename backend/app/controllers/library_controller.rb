# Estante de cada criança: o que quer ler, está lendo e já leu; e os sinais de interesse.
class LibraryController < ApplicationController
  before_action :load_profile

  # GET /profiles/:profile_id/library
  def index
    render json: @profile.leituras(idioma).includes(:title).order(updated_at: :desc).map(&:view)
  end

  # PUT /profiles/:profile_id/library/:slug { status?, liked?, page?, pages_total?, quiz_score?, quiz_total?, diary? }
  def upsert
    title = Title.visible.find_by!(slug: params[:slug])
    entry = @profile.leituras(idioma).find_or_initialize_by(title: title)
    # A situação só avança (quero ler -> lendo -> lido): ninguém desfaz uma leitura pela estante.
    # "Lendo" e "lido" chegam do leitor, ao virar as páginas e ao chegar ao fim.
    if params.key?(:status) && ReadingEntry::ORDEM.key?(params[:status].to_s) &&
       ReadingEntry::ORDEM[params[:status].to_s] > ReadingEntry::ORDEM.fetch(entry.status.to_s, -1)
      entry.status = params[:status]
    end
    # Avaliar só depois de ler.
    entry.liked = ActiveModel::Type::Boolean.new.cast(params[:liked]) if params.key?(:liked) && entry.status == "lido"
    %i[page pages_total quiz_score quiz_total].each { |k| entry[k] = params[k].to_i if params.key?(k) && !params[k].nil? }
    entry.diary = params[:diary].to_s.strip.presence if params.key?(:diary)
    entry.status ||= "quero_ler"
    avancou = entry.page_changed? && entry.page.to_i > entry.page_was.to_i || (entry.status_changed? && entry.status == "lido")
    entry.save!
    ReadingNight.registrar!(@profile) if avancou # mais uma estrela no céu da família

    render json: entry.view
  end

  # DELETE /profiles/:profile_id/library/:slug -> tira da lista "quero ler".
  # Leitura em andamento ou terminada nunca é apagada por aqui: ela carrega o histórico da criança
  # (datas, página, avaliação, diário), e um toque no botão já marcado apagava tudo isso.
  def destroy
    title = Title.find_by!(slug: params[:slug])
    @profile.leituras(idioma).where(title: title, status: "quero_ler").destroy_all
    head :no_content
  end

  # GET /profiles/:profile_id/signals
  def signals
    render json: @profile.profile_signals.map { |s| s.slice(:kind, :key, :count, :last_at) }
  end

  # POST /profiles/:profile_id/signals { kind, key }
  def signal
    s = ProfileSignal.bump!(@profile, params.require(:kind), params.require(:key))
    render json: s.slice(:kind, :key, :count, :last_at)
  end

  private

  def load_profile = @profile = current_account.child_profiles.find(params[:profile_id])

  # Cada idioma tem a sua estante: o da leitura atual da criança, ou o pedido (quando a família tem acesso a ele).
  def idioma
    @idioma ||= Idiomas.valido?(params[:idioma]) && (params[:idioma] == @profile.lingua_nativa || current_account.idiomas?) ? params[:idioma] : @profile.idioma_efetivo
  end
end
