dcl_settings : default_dcl_settings { audit_level = 1; }

pl_baixa : dialog {
  label = "Arquitetônico";
  initial_focus = "parede";
  : boxed_column {
    : button {
      label = "Parede";
      mnemonic = "P";
      key = "parede";
    }
    : button {
      label = "Aberturas";
      mnemonic = "A";
      key = "abertura";
    }
    : button {
      label = "Biblioteca";
      mnemonic = "B";
      key = "biblioteca";
    }
    : button {
      label = "Converter";
      mnemonic = "C";
      key = "converter";
    }
    : button {
      label = "Cotagem";
      mnemonic = "o";
      key = "cotagem";
    }
  }
  : button {
    label = "Sair";
    mnemonic = "S";
    key = "cancel";
    alignment = centered;
    fixed_width = true;
    is_cancel = true;
    width = 7;
  }
}

converter_ph : dialog {
  label = "Converter";
  : boxed_column {
    : row {
      : image_button {
        key = "no";
        aspect_ratio = 100;
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 13;
      }
      : image_button {
        key = "n";
        aspect_ratio = 100;
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 13;
      }
      : image_button {
        key = "ne";
        aspect_ratio = 100;
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 13;
      }
    }
    : row {
      : image_button {
        key = "o";
        aspect_ratio = 100;
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 13;
      }
      : image_button {
        key = "plan";
        aspect_ratio = 100;
        fixed_height = true;
        fixed_width = true;
        height = 6;
        is_enabled = false;
        is_tab_stop = false;
        width = 13;
      }
      : image_button {
        key = "e";
        aspect_ratio = 100;
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 13;
      }
    }
    : row {
      : image_button {
        key = "so";
        aspect_ratio = 100;
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 13;
      }
      : image_button {
        key = "s";
        aspect_ratio = 100;
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 13;
      }
      : image_button {
        key = "se";
        aspect_ratio = 100;
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 13;
      }
    }
  }
  : button {
    label = "Cancelar";
    mnemonic = "C";
    key = "cancel";
    alignment = centered;
    fixed_width = true;
    is_cancel = true;
    width = 12;
  }
}

abertura_ph : dialog {
  label = "Aberturas";
  initial_focus = "lst";
  : boxed_column {
    : row {
      : column {
        : popup_list {
          key = "lst";
          edit_width = 19;
        }
        : edit_box {
          label = "Largura:";
          mnemonic = "L";
          key = "largura";
          edit_width = 10;
        }
      }
      : image {
        key = "sld";
        aspect_ratio = 100;
        fixed_height = true;
        fixed_width = true;
        height = 5;
        width = 12;
      }
    }
    : edit_box {
      label = "Layer:";
      mnemonic = "L";
      key = "layer";
      edit_limit = 255;
      edit_width = 23;
    }
  }
  : row {
    : button {
      label = "Inserir";
      mnemonic = "I";
      key = "accept";
      fixed_width = true;
      is_default = true;
      width = 12;
    }
    : button {
      label = "Sair";
      mnemonic = "S";
      key = "cancel";
      fixed_width = true;
      is_cancel = true;
      width = 12;
    }
  }
}

biblioteca_ph : dialog {
  label = "Biblioteca";
  initial_focus = "lst";
  : boxed_column {
    : row {
      : list_box {
        key = "pasta";
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 43;
      }
      : image {
        key = "sld";
        aspect_ratio = 100;
        fixed_height = true;
        fixed_width = true;
        height = 6;
        width = 20;
      }
    }
    : list_box {
      key = "lst";
      allow_accept = true;
      fixed_height = true;
      fixed_width = true;
      height = 15;
      width = 65;
    }
  }
  : row {
    : button {
      label = "Inserir";
      mnemonic = "I";
      key = "accept";
      fixed_width = true;
      is_default = true;
      width = 15;
    }
    : button {
      label = "Modo Slide";
      mnemonic = "M";
      key = "modo";
      fixed_width = true;
      width = 15;
    }
    : button {
      label = "Avançado";
      mnemonic = "A";
      key = "avancado";
      fixed_width = true;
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
  }
}

bib_icon_ph : dialog {
  label = "Biblioteca";
  initial_focus = "pasta";
  : boxed_column {
    : row {
      : list_box {
        key = "pasta";
        fixed_height = true;
        fixed_width = true;
        height = 20;
        width = 35;
      }
      : column {
        : row {
          : image_button {
            key = "i1";
            fixed_height = true;
            fixed_width = true;
            height = 5;
            width = 17;
          }
          : image_button {
            key = "i2";
            fixed_height = true;
            fixed_width = true;
            height = 5;
            width = 17;
          }
          : image_button {
            key = "i3";
            fixed_height = true;
            fixed_width = true;
            height = 5;
            width = 17;
          }
        }
        : row {
          : image_button {
            key = "i4";
            fixed_height = true;
            fixed_width = true;
            height = 5;
            width = 17;
          }
          : image_button {
            key = "i5";
            fixed_height = true;
            fixed_width = true;
            height = 5;
            width = 17;
          }
          : image_button {
            key = "i6";
            fixed_height = true;
            fixed_width = true;
            height = 5;
            width = 17;
          }
        }
        : row {
          : image_button {
            key = "i7";
            fixed_height = true;
            fixed_width = true;
            height = 5;
            width = 17;
          }
          : image_button {
            key = "i8";
            fixed_height = true;
            fixed_width = true;
            height = 5;
            width = 17;
          }
          : image_button {
            key = "i9";
            fixed_height = true;
            fixed_width = true;
            height = 5;
            width = 17;
          }
        }
        : row {
          : image_button {
            key = "i10";
            fixed_height = true;
            fixed_width = true;
            height = 5;
            width = 17;
          }
          : image_button {
            key = "i11";
            fixed_height = true;
            fixed_width = true;
            height = 5;
            width = 17;
          }
          : image_button {
            key = "i12";
            fixed_height = true;
            fixed_width = true;
            height = 5;
            width = 17;
          }
        }
        : text_part {
          key = "desc";
          fixed_width = true;
          width = 55;
        }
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
      label = "Modo Lista";
      mnemonic = "M";
      key = "modo";
      fixed_width = true;
      width = 15;
    }
    : button {
      label = "Avançado";
      mnemonic = "A";
      key = "avancado";
      fixed_width = true;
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

