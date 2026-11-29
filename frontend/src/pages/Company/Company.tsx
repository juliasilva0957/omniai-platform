
import {
  useEffect,
  useState,
  type FormEvent,
} from "react";

import axios from "axios";

import {
  Building2,
  Pencil,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  CalendarDays,
  ShieldCheck,
} from "lucide-react";

import { companiesService } from "../../services/companies.service";

import type {
  Company as CompanyData,
  UpdateCompany,
} from "../../types/company.types";

import "./Company.css";

const initialForm: UpdateCompany = {
  corporateName: "",
  tradeName: "",
  email: "",
  phone: "",
};

function formatCnpj(cnpj: string): string {
  return cnpj.replace(
    /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
    "$1.$2.$3/$4-$5"
  );
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      "Não foi possível comunicar com o servidor."
    );
  }

  return "Ocorreu um erro inesperado.";
}

export default function Company() {
  const [company, setCompany] =
    useState<CompanyData | null>(null);

  const [form, setForm] =
    useState<UpdateCompany>(initialForm);

  const [isLoading, setIsLoading] =
    useState(true);

  const [isEditing, setIsEditing] =
    useState(false);

  const [isSaving, setIsSaving] =
    useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function fillForm(data: CompanyData) {
    setForm({
      corporateName: data.corporateName,
      tradeName: data.tradeName,
      email: data.email ?? "",
      phone: data.phone ?? "",
    });
  }

  useEffect(() => {
    async function loadCompany() {
      try {
        setIsLoading(true);
        setError("");

        const data =
          await companiesService.getMyCompany();

        setCompany(data);
        fillForm(data);
      } catch (error) {
        setError(getErrorMessage(error));
      } finally {
        setIsLoading(false);
      }
    }

    void loadCompany();
  }, []);

  function handleChange(
    field: keyof UpdateCompany,
    value: string
  ) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function handleEdit() {
    setError("");
    setSuccess("");
    setIsEditing(true);
  }

  function handleCancel() {
    if (company) {
      fillForm(company);
    }

    setError("");
    setSuccess("");
    setIsEditing(false);
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!isEditing || isSaving) return;

    setError("");
    setSuccess("");

    if (
      !form.corporateName.trim() ||
      !form.tradeName.trim()
    ) {
      setError(
        "Preencha a razão social e o nome fantasia."
      );
      return;
    }

    try {
      setIsSaving(true);

      const updatedCompany =
        await companiesService.updateMyCompany({
          corporateName: form.corporateName.trim(),
          tradeName: form.tradeName.trim(),
          email: form.email?.trim() || null,
          phone: form.phone?.trim() || null,
        });

      setCompany(updatedCompany);
      fillForm(updatedCompany);

      setIsEditing(false);

      setSuccess(
        "Dados da empresa atualizados com sucesso!"
      );
    } catch (error) {
      setError(getErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return (
      <div className="company-loading">
        <LoaderCircle
          size={32}
          className="company-spinner"
        />

        <p>Carregando dados da empresa...</p>
      </div>
    );
  }

  if (!company) {
    return (
      <div className="company-feedback company-error">
        <AlertCircle size={20} />

        <span>
          {error || "Empresa não encontrada."}
        </span>
      </div>
    );
  }

  return (
    <main className="company-page">
      <header className="company-page-header">
        <span className="company-eyebrow">
          CONFIGURAÇÕES
        </span>

        <h1>Minha Empresa</h1>

        <p>
          Visualize e gerencie os dados
          cadastrais da sua organização.
        </p>
      </header>

      {success && (
        <div
          className="company-feedback company-success"
          role="status"
        >
          <CheckCircle2 size={20} />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div
          className="company-feedback company-error"
          role="alert"
        >
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      <section className="company-profile-card">
        <div className="company-profile-icon">
          <Building2 size={34} />
        </div>

        <div className="company-profile-info">
          <h2>{company.tradeName}</h2>

          <p>{company.corporateName}</p>

          <span
            className={`company-status ${
              company.status === "ACTIVE"
                ? "company-status-active"
                : "company-status-inactive"
            }`}
          >
            {company.status === "ACTIVE"
              ? "Empresa ativa"
              : "Empresa inativa"}
          </span>
        </div>

        <div className="company-created">
          <CalendarDays size={19} />

          <div>
            <span>Data de cadastro</span>

            <strong>
              {new Date(
                company.createdAt
              ).toLocaleDateString("pt-BR")}
            </strong>
          </div>
        </div>
      </section>

      <section className="company-form-card">
        <div className="company-form-header">
          <div>
            <h2>Dados cadastrais</h2>

            <p>
              Informações gerais da sua empresa.
            </p>
          </div>

          {!isEditing && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleEdit}
            >
              <Pencil size={17} />
              Editar dados
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit}>
          <div className="company-form-grid">
            <div className="form-group">
              <label
                htmlFor="corporateName"
                className="form-label"
              >
                Razão social *
              </label>

              <input
                id="corporateName"
                className="form-input"
                value={form.corporateName}
                onChange={(event) =>
                  handleChange(
                    "corporateName",
                    event.target.value
                  )
                }
                disabled={!isEditing || isSaving}
                required
              />
            </div>

            <div className="form-group">
              <label
                htmlFor="tradeName"
                className="form-label"
              >
                Nome fantasia *
              </label>

              <input
                id="tradeName"
                className="form-input"
                value={form.tradeName}
                onChange={(event) =>
                  handleChange(
                    "tradeName",
                    event.target.value
                  )
                }
                disabled={!isEditing || isSaving}
                required
              />
            </div>

            <div className="form-group">
              <label
                htmlFor="cnpj"
                className="form-label"
              >
                CNPJ
              </label>

              <input
                id="cnpj"
                className="form-input"
                value={formatCnpj(company.cnpj)}
                disabled
              />

              <small className="company-field-hint">
                O CNPJ não pode ser alterado.
              </small>
            </div>

            <div className="form-group">
              <label
                htmlFor="phone"
                className="form-label"
              >
                Telefone
              </label>

              <input
                id="phone"
                type="tel"
                className="form-input"
                placeholder="(11) 99999-9999"
                value={form.phone ?? ""}
                onChange={(event) =>
                  handleChange(
                    "phone",
                    event.target.value
                  )
                }
                disabled={!isEditing || isSaving}
              />
            </div>

            <div className="form-group">
              <label
                htmlFor="email"
                className="form-label"
              >
                Email corporativo
              </label>

              <input
                id="email"
                type="email"
                className="form-input"
                value={form.email ?? ""}
                onChange={(event) =>
                  handleChange(
                    "email",
                    event.target.value
                  )
                }
                disabled={!isEditing || isSaving}
              />
            </div>

            <div className="form-group">
              <label
                htmlFor="status"
                className="form-label"
              >
                Situação cadastral
              </label>

              <input
                id="status"
                className="form-input"
                value={
                  company.status === "ACTIVE"
                    ? "Ativa"
                    : "Inativa"
                }
                disabled
              />
            </div>
          </div>

          {isEditing && (
            <div className="company-form-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleCancel}
                disabled={isSaving}
              >
                <X size={18} />
                Cancelar
              </button>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSaving}
              >
                {isSaving ? (
                  <LoaderCircle
                    size={18}
                    className="company-spinner"
                  />
                ) : (
                  <Save size={18} />
                )}

                {isSaving
                  ? "Salvando..."
                  : "Salvar alterações"}
              </button>
            </div>
          )}
        </form>
      </section>

      <section className="company-security-card">
        <div className="company-security-icon">
          <ShieldCheck size={25} />
        </div>

        <div>
          <h3>Segurança e privacidade</h3>

          <p>
            Os dados da sua organização são
            vinculados à sua empresa. O acesso
            às informações cadastrais é restrito
            aos administradores autorizados.
          </p>
        </div>
      </section>
    </main>
  );
}
