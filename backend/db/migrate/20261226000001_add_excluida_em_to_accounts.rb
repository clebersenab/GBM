class AddExcluidaEmToAccounts < ActiveRecord::Migration[8.0]
  def change
    add_column :accounts, :excluida_em, :datetime
  end
end
