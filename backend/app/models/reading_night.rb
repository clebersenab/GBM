# Uma noite de leitura: a criança avançou em um livro naquele dia. Leituras até as 4h da manhã
# contam para a noite anterior. Registrar de novo na mesma noite não muda nada.
class ReadingNight < ApplicationRecord
  ZONA = "America/Sao_Paulo".freeze

  belongs_to :account
  belongs_to :child_profile

  def self.noite_de(t = Time.current) = (t.in_time_zone(ZONA) - 4.hours).to_date

  def self.registrar!(profile, t = Time.current)
    insert_all([{ account_id: profile.account_id, child_profile_id: profile.id, noite: noite_de(t),
                  created_at: Time.current, updated_at: Time.current }],
               unique_by: %i[child_profile_id noite])
  end
end
