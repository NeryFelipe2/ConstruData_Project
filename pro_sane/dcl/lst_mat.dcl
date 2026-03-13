dcl_settings : default_dcl_settings { audit_level = 1; }

lst_mat : dialog {
  label = "Listar Materiais utilizados";
  key = "label";
  initial_focus = "lst_mat";
  : row {
    : boxed_column {
      label = "Materiais ";
      mnemonic = "M";
      : list_box {
        label = "Gerar lista dos materiais:";
        mnemonic = "M";
        key = "lst_mat";
        fixed_height = true;
        height = 15;
        multiple_select = true;
        tabs = "4";
      }
      : text_part {
        label = "Pressione 'Ctrl' e clique no";
      }
      : text_part {
        label = "item para adicionar ou remover";
      }
    }
    : column {
      : boxed_column {
        label = "Opções";
        : boxed_radio_column {
          label = "Abrangência";
          : radio_button {
            label = "Listar Todo o desenho";
            mnemonic = "T";
            key = "lst_total";
          }
          : radio_button {
            label = "Listar Parte do desenho";
            mnemonic = "L";
            key = "lst_parcial";
          }
          : radio_button {
            label = "Listar todo o Projeto";
            mnemonic = "P";
            key = "lst_global";
          }
        }
        : row {
          : edit_box {
            label = "Repetições:";
            mnemonic = "R";
            key = "lst_rep";
            edit_width = 5;
          }
          : spacer {
            width = 9;
          }
        }
        : toggle {
          label = "Gerar em arquivo texto";
          mnemonic = "G";
          key = "out_txt";
        }
        : toggle {
          label = "Gerar no desenho";
          mnemonic = "G";
          key = "out_dwg";
        }
        : toggle {
          label = "Visualizar no Notepad";
          mnemonic = "V";
          key = "out_edt";
        }
        : toggle {
          label = "Exportar para Excel (.CSV)";
          mnemonic = "E";
          key = "out_csv";
        }
        : toggle {
          label = "Gerar em arquivo RTF (Word)";
          mnemonic = "F";
          key = "out_rtf";
        }
        : toggle {
          label = "Gerar em arquivo HTML";
          mnemonic = "H";
          key = "out_html";
        }
      }
    }
  }
  : row {
    : spacer {
      fixed_width = true;
      width = 16;
    }
    : button {
      label = "Continuar";
      mnemonic = "C";
      key = "accept";
      fixed_width = true;
      is_default = true;
      width = 14;
    }
    : spacer {
      fixed_width = true;
      width = 2;
    }
    : button {
      label = "Sair";
      mnemonic = "S";
      key = "cancel";
      fixed_width = true;
      is_cancel = true;
      width = 14;
    }
    : spacer {
      fixed_width = true;
      width = 2;
    }
    : button {
      label = "Avançado";
      mnemonic = "A";
      key = "avancado";
      fixed_width = true;
      width = 14;
    }
  }
}

avancado : dialog {
  label = "'Layout' da Listagem";
  : boxed_row {
    label = "Coluna de numeração das linhas";
    : list_box {
      key = "n1";
      fixed_height = true;
      fixed_width = true;
      height = 3;
      list = "Utilizar\nNão utilizar";
      width = 10;
    }
    : edit_box {
      label = "Largura (caracteres):";
      mnemonic = "L";
      key = "n2";
      edit_width = 4;
    }
    : edit_box {
      label = "Título";
      mnemonic = "T";
      key = "n3";
      edit_width = 10;
    }
    : popup_list {
      label = "Posição:";
      mnemonic = "P";
      key = "n4";
      edit_width = 4;
      list = "1ª\n2ª\n3ª\n4ª\n5ª\n6ª";
    }
  }
  : boxed_row {
    label = "Coluna - Quantidade";
    : list_box {
      key = "q1";
      fixed_height = true;
      fixed_width = true;
      height = 3;
      list = "Utilizar\nNão utilizar";
      width = 10;
    }
    : edit_box {
      label = "Largura (caracteres):";
      mnemonic = "L";
      key = "q2";
      edit_width = 4;
    }
    : edit_box {
      label = "Título";
      mnemonic = "T";
      key = "q3";
      edit_width = 10;
    }
    : popup_list {
      label = "Posição:";
      mnemonic = "P";
      key = "q4";
      edit_width = 4;
      list = "1ª\n2ª\n3ª\n4ª\n5ª\n6ª";
    }
  }
  : boxed_row {
    label = "Coluna - Unidade";
    : list_box {
      key = "u1";
      fixed_height = true;
      fixed_width = true;
      height = 3;
      list = "Utilizar\nNão utilizar";
      width = 10;
    }
    : edit_box {
      label = "Largura (caracteres):";
      mnemonic = "L";
      key = "u2";
      edit_width = 4;
    }
    : edit_box {
      label = "Título";
      mnemonic = "T";
      key = "u3";
      edit_width = 10;
    }
    : popup_list {
      label = "Posição:";
      mnemonic = "P";
      key = "u4";
      edit_width = 4;
      list = "1ª\n2ª\n3ª\n4ª\n5ª\n6ª";
    }
  }
  : boxed_row {
    label = "Coluna - Dimensão";
    : list_box {
      key = "d1";
      fixed_height = true;
      fixed_width = true;
      height = 3;
      list = "Utilizar\nNão utilizar";
      width = 10;
    }
    : edit_box {
      label = "Largura (caracteres):";
      mnemonic = "L";
      key = "d2";
      edit_width = 4;
    }
    : edit_box {
      label = "Título";
      mnemonic = "T";
      key = "d3";
      edit_width = 10;
    }
    : popup_list {
      label = "Posição:";
      mnemonic = "P";
      key = "d4";
      edit_width = 4;
      list = "1ª\n2ª\n3ª\n4ª\n5ª\n6ª";
    }
  }
  : boxed_row {
    label = "Coluna - Código";
    mnemonic = "C";
    : list_box {
      key = "c1";
      fixed_height = true;
      fixed_width = true;
      height = 3;
      list = "Utilizar\nNão utilizar";
      width = 10;
    }
    : edit_box {
      label = "Largura (caracteres):";
      mnemonic = "L";
      key = "c2";
      edit_width = 4;
    }
    : edit_box {
      label = "Título";
      mnemonic = "T";
      key = "c3";
      edit_width = 10;
    }
    : popup_list {
      label = "Posição:";
      mnemonic = "P";
      key = "c4";
      edit_width = 4;
      list = "1ª\n2ª\n3ª\n4ª\n5ª\n6ª";
    }
  }
  : boxed_row {
    label = "Coluna - Descrição";
    : list_box {
      key = "e1";
      fixed_height = true;
      fixed_width = true;
      height = 3;
      list = "Utilizar\nNão utilizar";
      width = 10;
    }
    : edit_box {
      label = "Largura (caracteres):";
      mnemonic = "L";
      key = "e2";
      edit_width = 4;
    }
    : edit_box {
      label = "Título";
      mnemonic = "T";
      key = "e3";
      edit_width = 10;
    }
    : popup_list {
      label = "Posição:";
      mnemonic = "P";
      key = "e4";
      edit_width = 4;
      list = "1ª\n2ª\n3ª\n4ª\n5ª\n6ª";
    }
  }
  : row {
    : spacer {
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
    }
  }
}

