class AddCpfToPayments < ActiveRecord::Migration[8.0]
  def change
    add_column :payments, :cpf, :string
  end
end
