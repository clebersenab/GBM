class Account < ApplicationRecord
  THEMES = %w[dark light].freeze
  has_secure_password :password, validations: false

  has_many :sessions, dependent: :destroy
  has_many :child_profiles, dependent: :destroy
  has_many :reading_nights, dependent: :delete_all
  has_one :subscription, dependent: :destroy
  has_many :cancellations, dependent: :destroy
  has_many :downloads, dependent: :destroy
  has_many :payments, dependent: :destroy
  has_many :contatos, -> { order(created_at: :desc) }, dependent: :destroy
  has_many :owned_titles, through: :downloads, source: :title

  MAX_PROFILES = 5
  ACCESS_STATUSES = %w[cadastrado liberado bloqueado].freeze

  validates :email, presence: true, uniqueness: true, format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :password, length: { minimum: 8, message: "deve ter pelo menos 8 caracteres" }, allow_nil: true
  validates :access_status, inclusion: { in: ACCESS_STATUSES }
  validate :telefone_valido, if: :phone_changed?
  validates :theme, inclusion: { in: THEMES }, allow_nil: true
  validate :release_period, if: -> { access_status == "liberado" }

  scope :pais, -> { where(admin: false, editor: false) }

  # Equipe: cada pessoa tem um perfil só (admin, escritor ou ilustrador).
  PERFIS_EQUIPE = %w[admin escritor ilustrador].freeze
  validate :um_perfil_so
  def perfil_equipe = PERFIS_EQUIPE.find { |k| self[k] }
  def perfil_equipe=(p)
    PERFIS_EQUIPE.each { |k| self[k] = (k == p.to_s) }
  end

  # Escritor e ilustrador fazem parte da equipe (editor = acesso à administração das histórias).
  before_save { self.editor = escritor || ilustrador if will_save_change_to_escritor? || will_save_change_to_ilustrador? }

  normalizes :email, with: ->(e) { e.to_s.strip.downcase }
  normalizes :cpf, with: ->(c) { c.to_s.gsub(/\D/, "").presence }

  # Liberado pelo admin dentro do período definido.
  def released?
    access_status == "liberado" && access_from.present? && access_until.present? &&
      Time.current.between?(access_from, access_until)
  end

  # Acesso pleno: liberação manual vigente OU assinatura paga ativa. Bloqueio vence tudo.
  def full_access?
    return false if access_status == "bloqueado"
    released? || subscription&.active? || false
  end

  # Outros idiomas: equipe sempre; família com o plano de todos os idiomas ativo. Bloqueio vence tudo.
  def idiomas?
    return false if access_status == "bloqueado"
    return true if admin? || editor?
    sub = subscription
    (sub&.active? && sub.plano&.idiomas) || false
  end

  # O seletor de idioma aparece para quem tem acesso; para os demais, só quando os idiomas forem abertos a todos (com cadeado).
  def ve_idiomas? = idiomas? || Idiomas.aberto?

  def renewal_canceled? = renewal_canceled_at.present?

  def owns?(title) = downloads.exists?(title_id: title.id)

  def access_summary
    sub = subscription
    reason = if access_status == "bloqueado" then "bloqueado"
             elsif released? then "liberado"
             elsif sub&.active? then "assinatura"
             else "sem_acesso"
             end
    { full_access: full_access?, reason: reason, idiomas: idiomas?, ve_idiomas: ve_idiomas?, access_status: access_status,
      access_until: (access_until if access_status == "liberado"),
      subscription: sub && { plan: sub.plan, status: sub.status, active: sub.active?, current_period_end: sub.current_period_end } }
  end

  private

  def um_perfil_so
    errors.add(:base, "cada pessoa da equipe tem um perfil só") if PERFIS_EQUIPE.count { |k| self[k] } > 1
  end

  # Telefone com DDD: 10 ou 11 dígitos (o 55 do Brasil na frente também vale).
  def telefone_valido
    return if phone.blank?
    d = phone.gsub(/\D/, "").sub(/\A55(?=\d{10,11}\z)/, "")
    errors.add(:phone, "precisa ter DDD e número") unless d.length.between?(10, 11)
  end

  def release_period
    errors.add(:access_from, "obrigatório para liberar") if access_from.blank?
    errors.add(:access_until, "obrigatório para liberar") if access_until.blank?
    errors.add(:access_until, "deve ser depois do início") if access_from && access_until && access_until <= access_from
  end
end
