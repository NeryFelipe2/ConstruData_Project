dcl_settings : default_dcl_settings { audit_level = 1; }

cad_pcs : dialog {
  label = "Cadastro de peças acessórias";
  : boxed_column {
    label = "Pastas";
    : text {
      key = "txt_dir";
      fixed_width = true;
      width = 80;
    }
    : row {
      : spacer {
      }
      : text {
        label = "Pasta:";
      }
      : list_box {
        key = "lst_dir";
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 70;
      }
    }
    : row {
      : button {
        label = "Criar Pasta";
        mnemonic = "C";
        key = "add_tip";
        fixed_width = true;
        width = 25;
      }
      : button {
        label = "Renomear Pasta";
        mnemonic = "R";
        key = "edt_tip";
        fixed_width = true;
        width = 25;
      }
      : button {
        label = "Excluir Pasta";
        mnemonic = "x";
        key = "del_tip";
        fixed_width = true;
        width = 25;
      }
    }
  }
  : boxed_column {
    label = "Peças";
    : list_box {
      label = "Unid.  Código                                      Descrição";
      mnemonic = "U";
      key = "lst_pcs";
      fixed_height = true;
      fixed_width = true;
      height = 16;
      tabs = "5 30";
      width = 80;
    }
    : row {
      : button {
        label = "Adicionar Peça";
        mnemonic = "A";
        key = "add";
        fixed_width = true;
        width = 25;
      }
      : button {
        label = "Modificar Peça";
        mnemonic = "M";
        key = "edt";
        fixed_width = true;
        width = 25;
      }
      : button {
        label = "Apagar Peça";
        mnemonic = "p";
        key = "del";
        fixed_width = true;
        width = 25;
      }
    }
  }
  : button {
    label = "Sair";
    mnemonic = "S";
    key = "cancel";
    alignment = centered;
    fixed_width = true;
    is_cancel = true;
    width = 25;
  }
}

get_pcs : dialog {
  label = "Lista de peças acessórias";
  : boxed_column {
    label = "Pastas";
    : text {
      key = "txt_dir";
      fixed_width = true;
      width = 80;
    }
    : row {
      : spacer {
      }
      : text {
        label = "Pasta:";
      }
      : list_box {
        key = "lst_dir";
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 70;
      }
    }
  }
  : boxed_column {
    label = "Peças";
    : list_box {
      label = "Unid.  Código                                      Descrição";
      mnemonic = "U";
      key = "lst_pcs";
      allow_accept = true;
      fixed_height = true;
      fixed_width = true;
      height = 16;
      tabs = "5 30";
      width = 80;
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
      width = 25;
    }
    : button {
      label = "Cancelar";
      mnemonic = "C";
      key = "cancel";
      alignment = centered;
      fixed_width = true;
      is_cancel = true;
      width = 25;
    }
    : spacer {
    }
  }
}

add_pcs : dialog {
  label = "Lista de peças acessórias";
  : boxed_column {
    label = "Peças";
    : list_box {
      label = "Tipo             Quantid. Unid.  Distribuição     Descrição";
      mnemonic = "P";
      key = "lst_pcs";
      fixed_height = true;
      fixed_width = true;
      height = 16;
      list = "meio\t15\tpc\t/m\tdesc";
      multiple_select = true;
      tabs = "10 17 22 34";
      width = 80;
    }
    : row {
      : button {
        label = "Adicionar";
        mnemonic = "A";
        key = "add";
        fixed_width = true;
        width = 15;
      }
      : button {
        label = "Modificar";
        mnemonic = "M";
        key = "edt";
        fixed_width = true;
        width = 15;
      }
      : button {
        label = "Excluir";
        mnemonic = "E";
        key = "del";
        fixed_width = true;
        width = 15;
      }
      : spacer {
        width = 6;
      }
      : button {
        label = "Abrir";
        mnemonic = "b";
        key = "open";
        fixed_width = true;
        width = 11;
      }
      : button {
        label = "Salvar";
        mnemonic = "S";
        key = "save";
        fixed_width = true;
        width = 11;
      }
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
      width = 25;
    }
    : button {
      label = "Cancelar";
      mnemonic = "C";
      key = "cancel";
      alignment = centered;
      fixed_width = true;
      is_cancel = true;
      width = 25;
    }
    : spacer {
    }
  }
}

calc_perimetro : dialog {
  label = "Cálculo do perímetro";
  : boxed_column {
    : row {
      : image_button {
        key = "img";
        fixed_height = true;
        fixed_width = true;
        height = 5;
        width = 17;
      }
      : column {
        : list_box {
          label = "Seção:";
          mnemonic = "S";
          key = "lst";
          fixed_height = true;
          fixed_width = true;
          height = 5;
          list = "Retangular\nQuadrada\nCircular\nElíptica";
          width = 10;
        }
      }
    }
    : row {
      : edit_box {
        label = "A:";
        mnemonic = "A";
        key = "a";
        edit_width = 8;
      }
      : edit_box {
        label = "B:";
        mnemonic = "B";
        key = "b";
        edit_width = 8;
      }
    }
    : row {
      : spacer {
      }
      : edit_box {
        label = "Perímetro:";
        mnemonic = "P";
        key = "p";
        edit_width = 8;
      }
    }
  }
  ok_only;
}

get_secao_arcd : dialog {
  label = "Seção do Duto";
  : boxed_column {
    label = "Dados da Seção";
    : row {
      : image_button {
        key = "img";
        fixed_height = true;
        fixed_width = true;
        height = 5;
        width = 17;
      }
      : column {
        : list_box {
          label = "Seção:";
          mnemonic = "S";
          key = "lst";
          allow_accept = true;
          fixed_height = true;
          fixed_width = true;
          height = 5;
          list = "Retangular\nGiroval\nQuadrada\nCircular\nElíptica";
          width = 13;
        }
      }
    }
    : text_part {
      label = "Unidades em (cm)";
      key = "txt_und";
      fixed_width = true;
      width = 25;
    }
    : row {
      : edit_box {
        label = "A:";
        mnemonic = "A";
        key = "a";
        edit_width = 8;
      }
      : edit_box {
        label = "B:";
        mnemonic = "B";
        key = "b";
        edit_width = 8;
      }
    }
    : spacer {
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
      width = 12;
    }
    : button {
      label = "Cancelar";
      mnemonic = "C";
      key = "cancel";
      fixed_width = true;
      is_cancel = true;
      width = 12;
    }
    : spacer {
    }
  }
}

