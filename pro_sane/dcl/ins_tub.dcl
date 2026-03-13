dcl_settings : default_dcl_settings { audit_level = 1; }

ins_tub : dialog {
  label = "Inserir Tubos";
  key = "label";
  : row {
    : popup_list {
      label = "Material:";
      mnemonic = "M";
      key = "lst_mat";
      edit_width = 40;
    }
    : spacer {
    }
  }
  : boxed_row {
    label = "Tubos";
    : column {
      : list_box {
        label = "Tubo:";
        mnemonic = "T";
        key = "lst_tub";
        allow_accept = true;
        fixed_height = true;
        fixed_width = true;
        height = 7;
        width = 40;
      }
      : boxed_radio_row {
        label = "Desenho";
        : radio_button {
          label = "Tamanho Real";
          mnemonic = "R";
          key = "esq_0";
        }
        : radio_button {
          label = "Unifilar";
          mnemonic = "U";
          key = "esq_1";
        }
      }
    }
    : list_box {
      label = "Variações";
      mnemonic = "V";
      key = "lst_dim";
      allow_accept = true;
      fixed_height = true;
      fixed_width = true;
      height = 11;
      width = 15;
    }
  }
  : row {
    : spacer {
      width = 15;
    }
    : toggle {
      label = "Desenhar Traçado da Tubulação";
      mnemonic = "D";
      key = "tracado";
      alignment = centered;
    }
    : spacer {
    }
  }
  : spacer {
  }
  : row {
    : spacer {
    }
    : button {
      label = "Inserir";
      mnemonic = "I";
      key = "accept";
      fixed_width = true;
      is_default = true;
      width = 15;
    }
    : button {
      label = "Sair";
      mnemonic = "S";
      key = "cancel";
      fixed_width = true;
      is_cancel = true;
      width = 15;
    }
    : spacer {
    }
  }
}

