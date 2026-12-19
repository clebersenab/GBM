class ChildProfile < ApplicationRecord
  AGE_BANDS = %w[0-2 3-5 6-8 9-12].freeze
  AVATARS = %w[raposa leao baleia coruja tartaruga cabra onca papagaio].freeze

  belongs_to :account
  # reading_entries e quiz_attempts são as do português (tudo o que existia antes dos idiomas).
  # As de cada idioma: leituras(idioma) e tentativas(idioma).
  has_many :reading_entries, -> { where(idioma: Idiomas::ORIGEM) }, dependent: :destroy
  has_many :todas_leituras, class_name: "ReadingEntry", dependent: :destroy
  has_many :profile_signals, dependent: :destroy
  has_many :quiz_attempts, -> { where(idioma: Idiomas::ORIGEM) }, dependent: :destroy
  has_many :todas_tentativas, class_name: "QuizAttempt", dependent: :destroy
  has_many :palavras, dependent: :destroy
  has_many :reading_nights, dependent: :destroy

  validates :name, presence: true, length: { maximum: 30 }
  validates :age_band, inclusion: { in: AGE_BANDS }
  validates :avatar, inclusion: { in: AVATARS }
  validates :idioma, :lingua_nativa, inclusion: { in: Idiomas::TODOS }
  validate :profile_limit, on: :create
  validate :focus_size
  validate :data_valida
  validates :birth_year, numericality: { only_integer: true, greater_than_or_equal_to: ->(_) { Date.current.year - 18 }, less_than_or_equal_to: ->(_) { Date.current.year } }, allow_nil: true
  before_validation :faixa_pelo_ano

  def leituras(idioma = idioma_efetivo) = ReadingEntry.where(child_profile_id: id, idioma: idioma)
  def tentativas(idioma = idioma_efetivo) = QuizAttempt.where(child_profile_id: id, idioma: idioma)

  # O idioma em que a criança lê de fato: o escolhido, se a família tem acesso a ele; senão, a língua nativa.
  # Quem volta para o plano de um idioma só reabre na língua nativa, com o resto guardado.
  def idioma_efetivo
    return idioma if idioma == lingua_nativa
    account&.idiomas? ? idioma : lingua_nativa
  end

  def view = slice(:id, :name, :avatar, :age_band, :birth_date, :birth_year, :focus_valores, :focus_caminhos, :idioma, :lingua_nativa)
                .merge("idioma_efetivo" => idioma_efetivo)

  private

  # Com a data (ou só o ano, nos perfis antigos) de nascimento, o ano e a faixa de idade se ajustam sozinhos.
  def faixa_pelo_ano
    self.birth_year = birth_date.year if birth_date
    return unless birth_year.is_a?(Integer)
    hoje = Date.current
    idade = birth_date ? hoje.year - birth_date.year - (hoje < birth_date + (hoje.year - birth_date.year).years ? 1 : 0) : hoje.year - birth_year
    self.age_band = idade <= 2 ? "0-2" : idade <= 5 ? "3-5" : idade <= 8 ? "6-8" : "9-12"
  end

  def data_valida
    return unless birth_date
    errors.add(:birth_date, "não pode ser no futuro") if birth_date > Date.current
    errors.add(:birth_date, "parece antiga demais para um perfil de criança") if birth_date < Date.current - 18.years
  end

  def focus_size
    errors.add(:base, "escolha até 5 valores e 5 jornadas") if focus_valores.size > 5 || focus_caminhos.size > 5
  end

  def profile_limit
    return unless account && account.child_profiles.count >= Account::MAX_PROFILES
    errors.add(:base, "limite de #{Account::MAX_PROFILES} perfis por família")
  end
end
