class ProfilesController < ApplicationController
  def index = render(json: current_account.child_profiles.order(:created_at).map(&:view))

  def create
    return render(json: { error: "Informe a data de nascimento da criança." }, status: :unprocessable_entity) if params.dig(:profile, :birth_date).blank?
    profile = current_account.child_profiles.create!(profile_params)
    render json: profile.view, status: :created
  end

  def update
    profile = current_account.child_profiles.find(params[:id])
    novo = params.dig(:profile, :idioma)
    if novo.present? && novo != profile.lingua_nativa && !current_account.idiomas?
      return render(json: { error: "Outros idiomas fazem parte do plano E-books em todos os idiomas.", code: "plano_idiomas" }, status: :forbidden)
    end
    profile.update!(profile_params)
    render json: profile.view
  end

  def destroy
    current_account.child_profiles.find(params[:id]).destroy!
    head :no_content
  end

  private

  def profile_params
    p = params.require(:profile).permit(:name, :avatar, :age_band, :birth_year, :birth_date, :idioma, focus_valores: [], focus_caminhos: [])
    %i[focus_valores focus_caminhos].each { |k| p[k] = Array(p[k]).compact_blank.uniq if p.key?(k) }
    p[:birth_year] = p[:birth_year].presence&.to_i if p.key?(:birth_year)
    p.delete(:birth_date) if p.key?(:birth_date) && p[:birth_date].blank? # editar sem mexer na data não a apaga
    p
  end
end
