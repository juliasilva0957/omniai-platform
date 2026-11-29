import { api } from "./api";

import type {
  Company,
  UpdateCompany,
} from "../types/company.types";

export const companiesService = {
  async getMyCompany(): Promise<Company> {
    const response = await api.get<Company>(
      "/companies/me"
    );

    return response.data;
  },

  async updateMyCompany(
    data: UpdateCompany
  ): Promise<Company> {
    const response = await api.put<Company>(
      "/companies/me",
      data
    );

    return response.data;
  },
};