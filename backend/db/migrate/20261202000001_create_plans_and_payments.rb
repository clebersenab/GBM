# Planos de assinatura (periodicidade e valor) e pagamentos recebidos.
# Sem gateway por enquanto: o pagamento é registrado pelo admin (ou, no futuro, pelo gateway).
class CreatePlansAndPayments < ActiveRecord::Migration[8.0]
  def up
    create_table :plans do |t|
      t.string :slug, null: false
      t.string :nome, null: false
      t.integer :meses, null: false, default: 1            # periodicidade: 1 = mensal, 12 = anual
      t.integer :preco_centavos, null: false, default: 0
      t.boolean :recorrente, null: false, default: true   # renova sozinha ao fim do período
      t.boolean :ativo, null: false, default: true        # aparece para venda
      t.timestamps
    end
    add_index :plans, :slug, unique: true

    create_table :payments do |t|
      t.references :account, null: false, foreign_key: true
      t.string :plan_slug
      t.integer :valor_centavos, null: false
      t.datetime :pago_em, null: false
      t.string :origem, null: false, default: "admin"     # admin | gateway
      t.string :observacao
      t.timestamps
    end
    add_index :payments, :pago_em

    execute <<~SQL
      INSERT INTO plans (slug, nome, meses, preco_centavos, recorrente, ativo, created_at, updated_at) VALUES
        ('mensal', 'Mensal recorrente', 1, 1990, true, true, now(), now()),
        ('anual', 'Anual', 12, 0, false, false, now(), now())
    SQL
  end

  def down
    drop_table :payments
    drop_table :plans
  end
end
