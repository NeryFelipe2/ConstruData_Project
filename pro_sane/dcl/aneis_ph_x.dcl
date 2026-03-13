dcl_settings : default_dcl_settings { audit_level = 1; }

planilha_chv : dialog {
  label = "Planilha";
  key = "label";
  : row {
    : text_part {
      key = "tit10";
      fixed_width = true;
      width = 43;
    }
    : text_part {
      key = "tit1";
      fixed_width = true;
      width = 100;
    }
  }
  : row {
    : text_part {
      key = "tit20";
      fixed_width = true;
      width = 43;
    }
    : text_part {
      key = "tit2";
      fixed_width = true;
      width = 100;
    }
  }
  : list_box {
    key = "lst";
    fixed_height = true;
    fixed_width = true;
    height = 25;
    list = "A\tB\t0.00\t0.00\t0.00\t0.00\t0.00\t0.00\t0.00\t0.00\t0.00\t0.0";
    multiple_select = true;
    tabs = "21 42 52 61 69 79 87 95 106 115 123";
    width = 142;
  }
  : row {
    : button {
      label = "Gripar na tela as conexões e tubos do(s) trecho(s)";
      mnemonic = "M";
      key = "gripar_trecho";
    }
  }
  : row {
    : boxed_row {
      label = "Exportar Planilha";
      : toggle {
        label = "Texto (.TXT)";
        mnemonic = "T";
        key = "gera_txt";
      }
      : toggle {
        label = "Excel (.CSV)";
        mnemonic = "E";
        key = "gera_csv";
      }
      : toggle {
        label = "No desenho";
        mnemonic = "N";
        key = "gera_dwg";
      }
    }
    : boxed_row {
      : button {
        label = "Indicar Pressão";
        mnemonic = "I";
        key = "id_trecho";
      }
      : button {
        label = "Zoom";
        mnemonic = "Z";
        key = "zoom";
      }
    }
    : button {
      label = "Sair";
      mnemonic = "S";
      key = "accept";
      fixed_width = true;
      height = 2.8;
      is_default = true;
      width = 10;
    }
  }
}

