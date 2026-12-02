# CPF do responsável (opcional por enquanto; será pedido quando houver pagamento online). Só dígitos.
class AddCpfToAccounts < ActiveRecord::Migration[8.0]
  def change
    add_column :accounts, :cpf, :string
    add_index :accounts, :cpf
  end
end
