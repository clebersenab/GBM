# Data de nascimento completa da criança (obrigatória ao criar o perfil). O ano de nascimento continua
# guardado para os perfis antigos que só informaram o ano.
class AddBirthDateToChildProfiles < ActiveRecord::Migration[8.0]
  def change
    add_column :child_profiles, :birth_date, :date
  end
end
