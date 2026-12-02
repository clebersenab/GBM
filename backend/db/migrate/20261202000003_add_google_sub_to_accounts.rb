# Entrar com o Google: guarda o identificador da conta Google ligada a esta conta.
class AddGoogleSubToAccounts < ActiveRecord::Migration[8.0]
  def change
    add_column :accounts, :google_sub, :string
    add_index :accounts, :google_sub, unique: true
  end
end
