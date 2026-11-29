export interface Company {
  id: number;
  corporateName: string;
  tradeName: string;
  cnpj: string;
  email: string | null;
  phone: string | null;
  status: "ACTIVE" | "INACTIVE";
  createdAt: string;
}

export interface UpdateCompany {
  corporateName: string;
  tradeName: string;
  email: string | null;
  phone: string | null;
}