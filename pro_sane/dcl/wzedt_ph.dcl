dcl_settings : default_dcl_settings { audit_level = 1; }

wzedt_ph : dialog {
  label = "Assistente de Projeto - Editar Item";
  : list_box {
    label = "Num. Sub-Prumada/Ponto de Utilização       Conexão/Agrupamento                       Dimensão             Cota(cm)";
    key = "lst_cnx";
    fixed_height = true;
    fixed_width = true;
    height = 10;
    tabs = "5 35 65 80";
    width = 90;
  }
  : row {
    : boxed_column {
      : button {
        label = "Alterar Conexão";
        mnemonic = "A";
        key = "edt_cnx";
      }
      : button {
        label = "Alterar Cota";
        mnemonic = "l";
        key = "edt_cot";
      }
      : button {
        label = "Alterar Tubo";
        mnemonic = "T";
        key = "edt_tub";
      }
      : button {
        label = "Renomear Sub-Prumada";
        mnemonic = "R";
        key = "edt_pru";
      }
      : button {
        label = "Sair";
        mnemonic = "S";
        key = "accept";
        fixed_width = true;
        is_default = true;
        width = 10;
      }
    }
    : list_box {
      label = "De     Para   Tubo                                                    Dimensão";
      key = "lst_tub";
      fixed_height = true;
      fixed_width = true;
      height = 10;
      tabs = "5 10 40";
      width = 55;
    }
  }
}

