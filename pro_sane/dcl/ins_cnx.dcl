dcl_settings : default_dcl_settings { audit_level = 1; }

ins_cnx : dialog {
  label = "Inserir Pontos";
  key = "label";
  initial_focus = "lst_cnx";
  : popup_list {
    label = "Material:";
    mnemonic = "M";
    key = "lst_mat";
    edit_width = 40;
  }
  : boxed_row {
    : column {
      : list_box {
        label = "Ponto:";
        mnemonic = "P";
        key = "lst_cnx";
        allow_accept = true;
        fixed_height = true;
        fixed_width = true;
        height = 10;
        width = 38;
      }
      : radio_row {
        : radio_button {
          label = "Detalhado";
          mnemonic = "D";
          key = "esq_0";
        }
        : radio_button {
          label = "Símbolo";
          mnemonic = "b";
          key = "esq_1";
        }
      }
    }
    : column {
      : boxed_radio_column {
        label = "Vista";
        : radio_button {
          label = "planta";
          mnemonic = "t";
          key = "vista_0";
        }
        : radio_button {
          label = "frontal";
          mnemonic = "f";
          key = "vista_1";
        }
        : radio_button {
          label = "lateral";
          mnemonic = "a";
          key = "vista_2";
        }
      }
      : image {
        key = "sld_cnx";
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 19;
      }
    }
  }
  : row {
    : column {
      : boxed_column {
        label = "Dimensões";
        : text_part {
          label = "Und.=()";
          key = "dim_und";
          fixed_width = true;
          width = 25;
        }
        : row {
          : edit_box {
            label = "L ou D:";
            mnemonic = "L";
            key = "dim_l";
            edit_width = 5;
          }
          : edit_box {
            label = "H:";
            mnemonic = "H";
            key = "dim_h";
            edit_width = 5;
          }
          : edit_box {
            label = "Z:";
            mnemonic = "Z";
            key = "dim_z";
            edit_width = 5;
          }
        }
      }
      : boxed_column {
        label = "Coordenada ' Z ' da face superior";
        mnemonic = "C";
        : list_box {
          key = "ref_z";
          allow_accept = true;
          fixed_height = true;
          fixed_width = true;
          height = 8;
          list = "Digitar coordenada 'Z'\nEncontrar coordenada 'Z' entre 2 Linhas\nEncontraoordenada 'Z' entre 2 Pontos\nCoordenada 'Z' entre 4 Pontos";
          width = 38;
        }
      }
    }
    : column {
      : toggle {
        label = "Identificar";
        mnemonic = "I";
        key = "chg_prop";
      }
      : toggle {
        label = "Visualizar limite";
        mnemonic = "V";
        key = "ver_circulo";
      }
      : toggle {
        label = "Inserir Auto";
        mnemonic = "u";
        key = "ins_auto";
      }
      : button {
        label = "Inserir";
        mnemonic = "I";
        key = "accept";
        is_default = true;
      }
      : button {
        label = "Inserir Vários";
        mnemonic = "V";
        key = "ins_multi";
      }
      : button {
        label = "Sair";
        mnemonic = "S";
        key = "cancel";
        is_cancel = true;
      }
      : spacer {
        width = 10;
      }
    }
  }
}

