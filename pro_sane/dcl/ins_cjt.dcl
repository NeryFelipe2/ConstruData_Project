dcl_settings : default_dcl_settings { audit_level = 1; }

ins_cjt : dialog {
  label = "Inserir Agrupamentos";
  initial_focus = "lst_cjt";
  : row {
    : popup_list {
      label = "Material:";
      mnemonic = "M";
      key = "lst_mat";
      edit_width = 40;
    }
    : spacer {
      width = 20;
    }
  }
  : boxed_row {
    label = "Agrupamentos";
    mnemonic = "A";
    : list_box {
      label = "Agrupamento:";
      mnemonic = "C";
      key = "lst_cjt";
      allow_accept = true;
      fixed_height = true;
      fixed_width = true;
      height = 15;
      width = 50;
    }
    : column {
      : list_box {
        label = "Variações";
        mnemonic = "V";
        key = "lst_dim";
        allow_accept = true;
        fixed_height = true;
        height = 10;
        tabs = "20";
        width = 20;
      }
      : image {
        key = "sld_cjt";
        height = 5;
        width = 20;
      }
    }
  }
  : row {
    : spacer {
      width = 10;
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
      width = 10;
    }
  }
}

