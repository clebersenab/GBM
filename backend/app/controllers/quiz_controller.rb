# Tentativas do quiz e o resumo de compreensão de cada perfil.
class QuizController < ApplicationController
  before_action :load_profile

  # POST /profiles/:profile_id/quiz { slug, respostas: [índice ou null, ...] }
  def create
    title = Title.published.find_by!(slug: params.require(:slug))
    a = QuizAttempt.registrar!(@profile, title, params[:respostas])
    return render(json: { ignorada: true, motivo: "nenhuma pergunta respondida" }) unless a

    entry = @profile.reading_entries.find_or_initialize_by(title: title)
    entry.status ||= "lendo"
    entry.update!(quiz_score: a.acertos, quiz_total: a.total)
    render json: a.view, status: :created
  end

  # GET /profiles/:profile_id/compreensao
  def show = render(json: Compreensao.new(@profile, request.base_url).to_h)

  private

  def load_profile = @profile = current_account.child_profiles.find(params[:profile_id])
end
