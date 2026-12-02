# Quem já era editor passa a ter as duas funções do fluxo novo.
class EditoresViramEscritorEIlustrador < ActiveRecord::Migration[8.0]
  def up = execute("UPDATE accounts SET escritor = true, ilustrador = true WHERE editor = true")
  def down; end
end
