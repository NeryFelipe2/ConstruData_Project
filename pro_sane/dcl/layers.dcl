dcl_settings : default_dcl_settings { audit_level = 1; }

layers : dialog {
  label = "Layers";
  initial_focus = "e1";
  : boxed_column {
    : list_box {
      label = "Descrição                                                                                                        Layer                                                         Cor";
      mnemonic = "D";
      key = "lst_lay";
      fixed_height = true;
      fixed_width = true;
      height = 20;
      list = "1\t2\t3";
      tabs = "60 93";
      width = 101;
    }
    : text_part {
      key = "txt_tit";
      fixed_width = true;
      width = 100;
    }
    : row {
      : edit_box {
        label = "Layer:";
        mnemonic = "L";
        key = "nom_lay";
        edit_limit = 255;
        edit_width = 50;
      }
      : button {
        label = "Modificar";
        mnemonic = "M";
        key = "edt_lay";
        fixed_width = true;
        width = 16;
      }
      : spacer {
      }
      : text_part {
        label = "Editar Cor:";
      }
      : image_button {
        key = "cor_lay";
        fixed_height = true;
        fixed_width = true;
        height = 1.7;
        width = 10;
      }
    }
  }
  : row {
    : spacer {
      width = 10;
    }
    : button {
      label = "Ok";
      mnemonic = "O";
      key = "accept";
      fixed_width = true;
      is_default = true;
      width = 15;
    }
    : button {
      label = "Cancelar";
      mnemonic = "C";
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

